# Performance handoff: incremental untagged wrapping

## Latest follow-up

The original treatment in this document has been superseded by
`perf/optimize-untagged-walk` and
`perf/optimize-and-defer-untagged-walk`.

See `OPTIMIZATION-COMPARISON.md` for the five-run comparison. The result keeps
the implementation decision open. The corrected scheduling-only pair removes a
paired median of 2.44 seconds from Principal loader time, 1.98 seconds from
Pacific, and 0.62 seconds from Blackstone. It makes the full drain 1.29 seconds
slower on Principal and 0.74 seconds slower on Pacific.

## Purpose

This note records the performance check of `perf/incremental-untagged-walk`
after its latest rewrite and explains how to reproduce it.

The measured treatment is
`ee11b50b21bb42dd5d863cc4f327228c2e1dafbe`. The control is the
treatment branch's parent,
`4146ac99fd61197530c9dfd3266bfbb5e32db211`.

The benchmark runner, compressed reports, and saved result are on the fork-only
branch `perf/incremental-untagged-benchmarks`. They are not intended for the
upstream pull request.

## Result

The rewrite fixed the prior multi-minute post-load regression. The loader still
disappears 28% to 33% earlier on the three wrap-heavy reports.

The tradeoff has not disappeared. Principal and Pacific take 15% to 17% longer
to finish all post-load work. While that work runs, their median p95 frame gap
is 50 ms instead of about 17 ms. Blackstone finishes in the same total time as
the control and has no measurable frame-spacing regression.

The highlight button handler itself remains cheap. Its treatment median was
3.3 ms to 7.8 ms. Measured wall latency was 12.6 ms to 28.5 ms.

## Repeated results

All values below are medians of five alternating treatment/control runs.
Times are milliseconds from navigation start.

| Fixture | Arm | Loader removed | Fully drained | Post-loader gap | p95 frame gap | Worst frame gap |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Principal inline | Treatment | 21,824.1 | 51,052.3 | 28,962.7 | 50.0 | 1,783.2 |
| Principal inline | Control | 31,757.7 | 44,207.8 | 12,450.1 | 16.7 | 1,850.0 |
| Pacific inline | Treatment | 13,931.0 | 33,231.5 | 19,355.0 | 50.0 | 883.3 |
| Pacific inline | Control | 20,920.9 | 28,340.0 | 7,414.3 | 16.8 | 966.6 |
| Blackstone inline | Treatment | 5,791.7 | 13,618.5 | 7,782.8 | 16.8 | 833.3 |
| Blackstone inline | Control | 8,091.1 | 13,641.6 | 5,602.8 | 16.8 | 833.2 |

Treatment deltas:

| Fixture | Loader saving | Loader change | Drain delta | Drain change |
| --- | ---: | ---: | ---: | ---: |
| Principal inline | 9,933.6 ms | 31.3% faster | 6,844.5 ms slower | 15.5% slower |
| Pacific inline | 6,989.9 ms | 33.4% faster | 4,891.5 ms slower | 17.3% slower |
| Blackstone inline | 2,299.4 ms | 28.4% faster | 23.1 ms faster | 0.2% faster |

The first treatment run was cold and was retained in each five-run set. Raw
runs and reduced summaries are in
`results/ee11b50b-vs-4146ac99.json`.

## Comparison with the previous implementation

The earlier 100-node batching revision produced these treatment drain times in
single smoke runs:

| Fixture | Previous treatment | Current treatment median |
| --- | ---: | ---: |
| Principal inline | about 320.2 s | 51.1 s |
| Pacific inline | about 246.2 s | 33.2 s |
| Blackstone inline | about 36.5 s | 13.6 s |

This comparison is directional. The old figures were single runs from the
previous branch history and a different control SHA. The current five-run
paired measurements are the figures to use for the latest branch.

## What is included

- `measure.js` is the external browser benchmark.
- `fixtures/*.html.gz` are the three generated reports. The runner expands the
  selected reports under the system temporary directory before measuring and
  removes them afterward.
- `fixtures/README.md` records fixture provenance, expanded hashes, and package
  hashes.
- `results/ee11b50b-vs-4146ac99.json` contains the saved raw runs and summaries.

The generated reports are self-contained apart from `ixbrlviewer.dev.js`.
Arelle packages and original filing downloads are not needed.

## Prerequisites

- Git
- A supported Node.js and npm installation
- Google Chrome on the local Chrome channel
- Enough memory to load a 267 MB generated report

Run measurements on an otherwise idle machine. Do not compare results from
separate sessions. The runner alternates treatment and control order so both
arms experience the same machine drift.

## Reproduce the saved comparison

Fetch the fork-only benchmark branch:

```bash
git remote get-url fork >/dev/null 2>&1 ||
  git remote add fork git@github.com:AustinMatherne/ixbrl-viewer.git
git fetch fork perf/incremental-untagged-benchmarks
git switch --detach fork/perf/incremental-untagged-benchmarks
npm ci
```

Create exact treatment and control worktrees:

```bash
git worktree add --detach /tmp/ixv-untagged-treatment \
  ee11b50b21bb42dd5d863cc4f327228c2e1dafbe
git worktree add --detach /tmp/ixv-untagged-control \
  4146ac99fd61197530c9dfd3266bfbb5e32db211
```

Install and build both arms:

```bash
(cd /tmp/ixv-untagged-treatment && npm ci && npm run font && npm run dev)
(cd /tmp/ixv-untagged-control && npm ci && npm run font && npm run dev)
```

Run the five-pair comparison from the benchmark checkout:

```bash
TREATMENT=/tmp/ixv-untagged-treatment \
CONTROL=/tmp/ixv-untagged-control \
RUNS=5 \
OUT=/tmp/ee11b50b-vs-4146ac99.json \
node perf-harness/incremental-untagged/measure.js
```

The default fixture order is Principal, Pacific, then Blackstone. Pass fixture
names to run a subset:

```bash
TREATMENT=/tmp/ixv-untagged-treatment \
CONTROL=/tmp/ixv-untagged-control \
RUNS=5 \
node perf-harness/incremental-untagged/measure.js blackstone--inline
```

For a faster loader-only check:

```bash
TREATMENT=/tmp/ixv-untagged-treatment \
CONTROL=/tmp/ixv-untagged-control \
STOP_AT_LOADER=1 \
RUNS=5 \
node perf-harness/incremental-untagged/measure.js
```

The runner writes raw runs, paired deltas, environment metadata, checkout
status, bundle SHA-256, and reduced summaries to
`perf-harness/incremental-untagged/out/` unless `OUT` is set. That directory is
ignored.

Useful options:

| Variable | Default | Purpose |
| --- | --- | --- |
| `TREATMENT` | Benchmark checkout | Checkout supplying the treatment bundle |
| `CONTROL` | Required | Checkout supplying the control bundle |
| `RUNS` | `5` | Alternating runs per fixture and arm |
| `STOP_AT_LOADER` | Unset | Set to `1` to skip post-load drain measurement |
| `TIMEOUT_MS` | `600000` | Per-page Puppeteer and protocol timeout |
| `PORT` | `8920` | Treatment server port. Control uses the next port |
| `HEADFUL` | Unset | Set to `1` for debugging only |
| `OUT` | Timestamped file under `out/` | JSON output path |

`HEADFUL=1` changes timings and must not be used for comparative evidence.

Clean up when finished:

```bash
git worktree remove --force /tmp/ixv-untagged-treatment
git worktree remove --force /tmp/ixv-untagged-control
```

## Protocol details

- The runner builds nothing and never changes either measured checkout.
- Each arm is served on a separate loopback port.
- Reports load with `review=1`, `search_on_startup=1`, and
  `highlight_facts_on_startup=1`.
- Loader removal is recorded by a direct-child `MutationObserver` on `#ixv`.
- Drain is recorded when `#ixv.post-processing-complete` and
  `#inspector.search-ready` are both present.
- Animation-frame timestamps are collected from the loader-visible frame
  through the drained frame.
- The untagged-number highlight button is clicked after the loader-visible
  frame. Handler time and command wall time are recorded.

## Interpretation

The 8 ms JavaScript budget and the direct `parent.textContent` check together
remove the prior catastrophic behavior. The measurement does not isolate which
change contributed how much.

The worst frame gaps are not worse than the control. They appear to come from
shared `postProcess` work rather than incremental untagged wrapping. The p95
frame gap does regress to 50 ms on Principal and Pacific, so the background
walk still reduces frame cadence while it runs.

This branch meets a narrow goal of showing the report sooner and avoiding a
slow first highlight click. It does not make the deferred work free.

## Questions for follow-up analysis

1. Is the 15% to 17% increase in total drain on Principal and Pacific an
   acceptable exchange for removing 7 to 10 seconds from blocking startup?
2. Is a 50 ms p95 frame gap acceptable during background preparation, or does
   the interaction requirement need a stricter latency target?
3. How much of the improvement comes from the 8 ms budget, and how much comes
   from replacing the jQuery parent-text read with `parent.textContent`?
4. Can browser layout and paint after each yielded batch be reduced without
   hiding the report?
5. What produces the shared 0.8 to 1.9 second worst frame gap in `postProcess`?
6. The branch is based on `4146ac99`, not current upstream `master`. Rebase and
   rerun the paired check before opening a pull request.
