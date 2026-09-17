const childProcess = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const stream = require("stream/promises");
const zlib = require("zlib");
const puppeteer = require("puppeteer-core");

const HARNESS_ROOT = __dirname;
const REPO_ROOT = path.resolve(HARNESS_ROOT, "../..");
const FIXTURE_ROOT = path.join(HARNESS_ROOT, "fixtures");
const BUNDLE_PATH = "iXBRLViewerPlugin/viewer/dist/ixbrlviewer.dev.js";
const DEFAULT_FIXTURES = [
    "principal--inline",
    "pacific--inline",
    "blackstone--inline",
];

const treatmentRoot = path.resolve(process.env.TREATMENT || REPO_ROOT);
const controlRoot = process.env.CONTROL
    ? path.resolve(process.env.CONTROL)
    : undefined;
const runs = Number(process.env.RUNS || 5);
const stopAtLoader = process.env.STOP_AT_LOADER === "1";
const timeout = Number(process.env.TIMEOUT_MS || 600000);
const firstPort = Number(process.env.PORT || 8920);
const fixtures = process.argv.slice(2);
const selectedFixtures = fixtures.length ? fixtures : DEFAULT_FIXTURES;
const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
const outputPath = path.resolve(
    process.env.OUT || path.join(HARNESS_ROOT, "out", `run-${stamp}.json`)
);
let expandedFixtureRoot;

if (!controlRoot) {
    throw new Error("Set CONTROL to a built checkout of the control commit.");
}
if (!Number.isInteger(runs) || runs < 1) {
    throw new Error("RUNS must be a positive integer.");
}

const arms = [
    { name: "treatment", root: treatmentRoot, port: firstPort },
    { name: "control", root: controlRoot, port: firstPort + 1 },
];

function gitValue(root, args) {
    return childProcess.execFileSync("git", ["-C", root, ...args], {
        encoding: "utf8",
    }).trim();
}

function armMetadata(arm) {
    const bundle = path.join(arm.root, BUNDLE_PATH);
    if (!fs.existsSync(bundle)) {
        throw new Error(`No built bundle at ${bundle}. Run npm run font and npm run dev.`);
    }
    const status = gitValue(arm.root, ["status", "--porcelain"]);
    return {
        name: arm.name,
        root: arm.root,
        port: arm.port,
        sha: gitValue(arm.root, ["rev-parse", "HEAD"]),
        branch: gitValue(arm.root, ["branch", "--show-current"]) || null,
        dirty: status !== "",
        status: status ? status.split("\n") : [],
        bundleBytes: fs.statSync(bundle).size,
        bundleSha256: crypto.createHash("sha256")
                .update(fs.readFileSync(bundle))
                .digest("hex"),
    };
}

function fixturePath(slug) {
    const file = path.join(FIXTURE_ROOT, `${slug}.html.gz`);
    if (!fs.existsSync(file)) {
        throw new Error(`Unknown fixture ${slug}.`);
    }
    return file;
}

async function expandFixtures() {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "ixv-untagged-fixtures-"));
    for (const slug of selectedFixtures) {
        const directory = path.join(root, slug);
        fs.mkdirSync(directory);
        await stream.pipeline(
            fs.createReadStream(fixturePath(slug)),
            zlib.createGunzip(),
            fs.createWriteStream(path.join(directory, "xbrlviewer.html"))
        );
    }
    return root;
}

function startServer(arm) {
    const bundle = path.join(arm.root, BUNDLE_PATH);
    return new Promise((resolve, reject) => {
        const server = http.createServer((request, response) => {
            const url = new URL(request.url, `http://127.0.0.1:${arm.port}`);
            const parts = url.pathname.split("/").filter(Boolean);
            const slug = parts[0];
            if (parts.at(-1) === "ixbrlviewer.dev.js") {
                response.writeHead(200, { "Content-Type": "text/javascript" });
                fs.createReadStream(bundle).pipe(response);
                return;
            }
            if (parts.at(-1) === "xbrlviewer.html") {
                response.writeHead(200, { "Content-Type": "text/html" });
                fs.createReadStream(
                    path.join(expandedFixtureRoot, slug, "xbrlviewer.html")
                ).pipe(response);
                return;
            }
            response.writeHead(404);
            response.end();
        });
        server.on("error", reject);
        server.listen(arm.port, "127.0.0.1", () => resolve(server));
    });
}

function installObserver() {
    const state = window.__UNTAGGED_PERF = {
        loaderRemoved: undefined,
        loaderRemovedFrame: undefined,
        drained: undefined,
        frames: [],
    };

    requestAnimationFrame(function recordFrame(time) {
        state.frames.push(time);
        requestAnimationFrame(recordFrame);
    });

    function attach() {
        const ixv = document.querySelector("#ixv");
        const inspector = document.querySelector("#inspector");
        if (!ixv || !inspector) {
            return false;
        }

        new MutationObserver((records) => {
            for (const record of records) {
                for (const node of record.removedNodes) {
                    if (node.nodeType === Node.ELEMENT_NODE &&
                            node.classList.contains("loader")) {
                        state.loaderRemoved = performance.now();
                        requestAnimationFrame(() => requestAnimationFrame((time) => {
                            state.loaderRemovedFrame = time;
                        }));
                    }
                }
            }
        }).observe(ixv, { childList: true });

        function checkDrained() {
            if (state.drained === undefined &&
                    ixv.classList.contains("post-processing-complete") &&
                    inspector.classList.contains("search-ready")) {
                state.drained = performance.now();
            }
        }

        new MutationObserver(checkDrained).observe(ixv, {
            attributes: true,
            attributeFilter: ["class"],
        });
        new MutationObserver(checkDrained).observe(inspector, {
            attributes: true,
            attributeFilter: ["class"],
        });
        checkDrained();
        return true;
    }

    if (!attach()) {
        const observer = new MutationObserver(() => {
            if (attach()) {
                observer.disconnect();
            }
        });
        observer.observe(document, { childList: true, subtree: true });
    }
}

function quantile(values, fraction) {
    const sorted = [...values].sort((a, b) => a - b);
    const index = Math.min(sorted.length - 1, Math.floor(sorted.length * fraction));
    return sorted[index];
}

function summarize(values) {
    const sorted = [...values].sort((a, b) => a - b);
    return {
        median: quantile(sorted, 0.5),
        min: sorted[0],
        max: sorted.at(-1),
        spread: sorted.at(-1) - sorted[0],
        n: sorted.length,
    };
}

async function measure(browser, arm, slug, run) {
    const page = await browser.newPage();
    await page.evaluateOnNewDocument(installObserver);
    const url = `http://127.0.0.1:${arm.port}/${slug}/xbrlviewer.html` +
        "?review=1&search_on_startup=1&highlight_facts_on_startup=1";
    await page.goto(url, { waitUntil: "load", timeout });
    await page.waitForFunction(
        () => window.__UNTAGGED_PERF?.loaderRemovedFrame !== undefined,
        { timeout, polling: 50 }
    );

    if (stopAtLoader) {
        const timing = await page.evaluate(() => window.__UNTAGGED_PERF);
        await page.close();
        return {
            arm: arm.name,
            slug,
            run,
            loaderRemoved: timing.loaderRemoved,
            loaderRemovedFrame: timing.loaderRemovedFrame,
        };
    }

    const clickWallStart = performance.now();
    const clickHandler = await page.evaluate(() => {
        const button = document.querySelector("#highlight-untagged-numbers");
        const start = performance.now();
        button.click();
        return performance.now() - start;
    });
    const clickWall = performance.now() - clickWallStart;

    await page.waitForFunction(
        () => window.__UNTAGGED_PERF?.drained !== undefined,
        { timeout, polling: 50 }
    );
    const drainedFrame = await page.evaluate(() => new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
    }));
    const timing = await page.evaluate(() => window.__UNTAGGED_PERF);
    await page.close();

    const frames = timing.frames.filter(
        (time) => time >= timing.loaderRemovedFrame && time <= drainedFrame
    );
    const frameGaps = frames.slice(1).map(
        (time, index) => time - frames[index]
    );
    return {
        arm: arm.name,
        slug,
        run,
        loaderRemoved: timing.loaderRemoved,
        loaderRemovedFrame: timing.loaderRemovedFrame,
        drained: timing.drained,
        drainedFrame,
        drainGap: timing.drained - timing.loaderRemoved,
        maxFrameGap: Math.max(0, ...frameGaps),
        p95FrameGap: frameGaps.length ? quantile(frameGaps, 0.95) : 0,
        frameGapsOver50: frameGaps.filter((gap) => gap > 50).length,
        clickHandler,
        clickWall,
    };
}

function buildSummaries(results) {
    const summaries = [];
    for (const slug of selectedFixtures) {
        for (const arm of arms) {
            const rows = results.filter(
                (row) => row.slug === slug && row.arm === arm.name
            );
            const summary = {
                slug,
                arm: arm.name,
                loaderRemoved: summarize(rows.map((row) => row.loaderRemoved)),
                loaderRemovedFrame: summarize(
                    rows.map((row) => row.loaderRemovedFrame)
                ),
            };
            if (!stopAtLoader) {
                Object.assign(summary, {
                    drained: summarize(rows.map((row) => row.drained)),
                    drainGap: summarize(rows.map((row) => row.drainGap)),
                    maxFrameGap: summarize(rows.map((row) => row.maxFrameGap)),
                    p95FrameGap: summarize(rows.map((row) => row.p95FrameGap)),
                    frameGapsOver50: summarize(
                        rows.map((row) => row.frameGapsOver50)
                    ),
                    clickHandler: summarize(rows.map((row) => row.clickHandler)),
                    clickWall: summarize(rows.map((row) => row.clickWall)),
                });
            }
            summaries.push(summary);
        }
    }
    return summaries;
}

function buildPairedDeltas(results) {
    const deltas = [];
    for (const slug of selectedFixtures) {
        for (let run = 0; run < runs; run++) {
            const treatment = results.find(
                (row) => row.slug === slug && row.run === run &&
                    row.arm === "treatment"
            );
            const control = results.find(
                (row) => row.slug === slug && row.run === run &&
                    row.arm === "control"
            );
            const metrics = stopAtLoader
                ? ["loaderRemoved"]
                : [
                    "loaderRemoved",
                    "drained",
                    "p95FrameGap",
                    "frameGapsOver50",
                    "maxFrameGap",
                ];
            deltas.push({
                slug,
                run,
                treatmentMinusControl: Object.fromEntries(metrics.map(
                    (metric) => [metric, treatment[metric] - control[metric]]
                )),
            });
        }
    }
    return deltas;
}

async function main() {
    for (const slug of selectedFixtures) {
        fixturePath(slug);
    }
    expandedFixtureRoot = await expandFixtures();
    const metadata = arms.map(armMetadata);
    const servers = await Promise.all(arms.map(startServer));
    const browser = await puppeteer.launch({
        channel: "chrome",
        headless: process.env.HEADFUL === "1" ? false : "new",
        args: ["--window-size=1440,900"],
        defaultViewport: { width: 1440, height: 900 },
        protocolTimeout: timeout,
    });
    const chrome = await browser.version();
    const results = [];
    try {
        for (const slug of selectedFixtures) {
            for (let run = 0; run < runs; run++) {
                const orderedArms = run % 2 ? [...arms].reverse() : arms;
                for (const arm of orderedArms) {
                    process.stderr.write(`${slug} ${arm.name} run ${run} ... `);
                    const result = await measure(browser, arm, slug, run);
                    results.push(result);
                    let message = `loader=${result.loaderRemoved.toFixed(1)}`;
                    if (!stopAtLoader) {
                        message += ` drained=${result.drained.toFixed(1)}` +
                            ` maxGap=${result.maxFrameGap.toFixed(1)}`;
                    }
                    process.stderr.write(`${message}\n`);
                }
            }
        }
    }
    finally {
        await browser.close();
        await Promise.all(servers.map((server) => new Promise(
            (resolve) => server.close(resolve)
        )));
        fs.rmSync(expandedFixtureRoot, { recursive: true, force: true });
    }

    const output = {
        stamp,
        runs,
        stopAtLoader,
        fixtures: selectedFixtures,
        config: {
            review: true,
            searchOnStartup: true,
            highlightFactsOnStartup: true,
        },
        machine: {
            platform: os.platform(),
            arch: os.arch(),
            cpus: os.cpus().length,
            model: os.cpus()[0]?.model,
            totalMemBytes: os.totalmem(),
        },
        chrome,
        arms: metadata,
        results,
        pairedDeltas: buildPairedDeltas(results),
        summaries: buildSummaries(results),
    };
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));
    console.log(`Wrote ${outputPath}`);
    console.log(JSON.stringify(output.summaries, null, 2));
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
