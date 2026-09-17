# Untagged optimization and deferral comparison

## Question

Does the optimized synchronous walk make post-load deferral unnecessary?

## Answer

The corrected comparison does not resolve the stated decision rule. Deferral
saves a paired median of 2.44 seconds on Principal and 1.98 seconds on Pacific.
Those results are below the earlier "several seconds" result, but they are not
around one second or less. Deferral saves 0.62 seconds on Blackstone.

Deferral makes the complete drain 1.29 seconds slower on Principal and 0.74
seconds slower on Pacific. Their p95 frame gap rises from about 16.7 ms to
50 ms. The synchronous branch has the better total-work and frame-cadence
result, but the decision rule needs a threshold for a roughly two-second loader
saving before either branch moves forward.

## Corrected scheduling comparison

The earlier isolated pair was confounded by the report-body hide and show in
`8bb09697`. The corrected pair compares `f38bc30f` with its synchronous parent
`449abd3b`. Both commits include the stack traversal and remove the hide and
show. Scheduling is the only implementation difference.

Five alternating full-drain runs produced these arm medians. The saving column
is the median of the five paired control-minus-treatment values.

| Fixture | Synchronous loader | Deferred loader | Paired loader saving | Synchronous drain | Deferred drain | Paired drain saving |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Principal inline | 24,418.1 ms | 21,976.2 ms | 2,441.9 ms | 36,632.7 ms | 38,062.9 ms | -1,288.4 ms |
| Pacific inline | 15,943.2 ms | 13,941.4 ms | 1,978.5 ms | 22,757.0 ms | 23,518.1 ms | -735.3 ms |
| Blackstone inline | 6,597.4 ms | 5,980.0 ms | 617.6 ms | 12,185.8 ms | 11,981.9 ms | 215.5 ms |

| Fixture | Arm | p95 frame gap | Frames over 50 ms | Worst frame gap |
| --- | --- | ---: | ---: | ---: |
| Principal inline | Synchronous | 16.8 ms | 2 | 1,833.3 ms |
| Principal inline | Deferred | 50.0 ms | 13 | 1,883.1 ms |
| Pacific inline | Synchronous | 16.7 ms | 2 | 933.3 ms |
| Pacific inline | Deferred | 50.0 ms | 8 | 950.0 ms |
| Blackstone inline | Synchronous | 16.8 ms | 2 | 900.0 ms |
| Blackstone inline | Deferred | 16.8 ms | 1 | 900.0 ms |

The per-run values below are deferred minus synchronous. Negative timing and
frame-gap values favor deferral. The retained first Principal run was an
outlier, with deferral 1.79 seconds slower at loader removal and 5.47 seconds
slower at drain.

| Fixture | Loader delta by run, ms | Drain delta by run, ms | p95 gap delta by run, ms | Over-50 delta by run | Worst-gap delta by run, ms |
| --- | --- | --- | --- | --- | --- |
| Principal inline | +1,793.5, -3,329.5, -2,309.5, -2,441.9, -2,514.3 | +5,466.2, +464.1, +1,208.3, +1,399.3, +1,288.4 | +33.2, +33.2, +33.2, +33.3, +33.2 | +11, +12, +13, +9, +6 | +183.3, +33.1, +33.3, +166.6, +33.3 |
| Pacific inline | -1,751.6, -1,914.3, -2,066.8, -2,118.8, -1,978.5 | +1,145.1, +728.3, +795.4, +438.6, +735.3 | +33.2, +33.2, +33.3, +33.3, +33.3 | +6, +6, +10, +3, +4 | +33.3, -16.6, +33.4, +83.3, +83.4 |
| Blackstone inline | -636.1, -600.8, +417.0, -632.4, -617.6 | -242.0, -177.6, +822.3, -256.7, -215.5 | 0.0, +16.4, +0.1, 0.0, +0.1 | -1, -1, -1, -1, -1 | +16.6, +0.1, -16.8, 0.0, -16.7 |

Raw result:
`results/f38bc30f-vs-449abd3b-full.json`.

## Cost of removing hide and show

Five alternating loader-only runs compare `59413d94` with `bc9c73da`. The
change saves a paired median of 2.01 seconds on Principal, 1.07 seconds on
Pacific, and 0.64 seconds on Blackstone.

| Fixture | Hide and show loader | No-hide loader | Paired saving | No-hide-minus-hide delta by run, ms |
| --- | ---: | ---: | ---: | --- |
| Principal inline | 26,549.3 ms | 24,578.2 ms | 2,005.7 ms | -260.5, -2,005.7, -1,971.1, -4,560.4, -2,308.2 |
| Pacific inline | 17,022.7 ms | 15,738.9 ms | 1,074.6 ms | -1,080.5, -1,783.7, -1,074.6, -1,073.8, -726.4 |
| Blackstone inline | 7,030.9 ms | 6,395.1 ms | 635.8 ms | -1,524.1, -635.8, -553.7, -549.7, -807.4 |

Raw result:
`results/59413d94-vs-bc9c73da-loader.json`.

The optional loader-only comparison against original control `4146ac99` gives
paired median savings of 7.50 seconds on Principal, 4.95 seconds on Pacific,
and 1.59 seconds on Blackstone. Its per-run no-hide-minus-control deltas are:

- Principal: -3,252.0, -7,348.9, -8,045.1, -7,498.8, and -7,629.7 ms.
- Pacific: -4,624.9, -4,659.9, -4,988.9, -5,060.4, and -4,950.5 ms.
- Blackstone: -1,557.0, -1,585.1, -1,656.4, -1,613.2, and -1,575.4 ms.

Raw result:
`results/59413d94-vs-4146ac99-loader.json`.

Every measured checkout had a clean Git status after its build. The result
metadata now saves the full status output and bundle SHA-256:

| Commit | Bundle SHA-256 |
| --- | --- |
| `f38bc30f` | `6cb820d4d267d28b71a367b9511e85bbbd00e8be68248c43d685f3f2bebcf764` |
| `449abd3b` | `915b35a2294730c2bf149bb882feb2535f09e4c16bde4588715e2e0b20f70f51` |
| `59413d94` | `41ff8359615284fc03b7a3763d2db431372f92cd9c2bf4ee9f0972931f97c025` |
| `bc9c73da` | `8645b1a2e50d5c72c19c4279fdd3c24eba549a904a1d8b5fc09ba3b1b3b64d23` |
| `4146ac99` | `85b6ab85ef888652e4558a287e5cce2d45dcb82e6ce7cb3d00b6150460ef1d8a` |

The sections below record the earlier, confounded comparisons. Do not use
their deferral conclusion.

## Earlier arms

| Arm | Commit | Contents |
| --- | --- | --- |
| Original control | `4146ac99` | Fork master before either branch |
| Optimized synchronous | `bc9c73da` | Plain DOM rewrite, unmatched-node skip, and batched `postProcess` height reads |
| Optimized synchronous stack | `8bb09697` | Optimized synchronous plus iterative stack traversal |
| Optimized and deferred | `b2a4db12` | Same stack traversal, moved after the loader with an 8 ms budget |

The direct branch comparison `b2a4db12` versus `bc9c73da` includes both the
stack rewrite and deferral. The decision about deferral therefore uses
`b2a4db12` versus its parent `8bb09697`.

## Optimized synchronous versus original control

Five alternating loader-only runs:

| Fixture | Original loader | Optimized loader | Saving | Change |
| --- | ---: | ---: | ---: | ---: |
| Principal inline | 32,153.6 ms | 27,024.7 ms | 5,128.9 ms | 16.0% faster |
| Pacific inline | 21,157.2 ms | 17,125.6 ms | 4,031.6 ms | 19.1% faster |
| Blackstone inline | 8,289.1 ms | 7,339.4 ms | 949.7 ms | 11.5% faster |

The optimization branch is a clear improvement over the original control. Its
remaining loader cost is still large compared with the campaign floors.

Raw result:
`results/bc9c73da-vs-4146ac99-loader.json`.

## Deferral isolated from the stack rewrite

Five alternating full-drain runs of `b2a4db12` against `8bb09697`:

| Fixture | Synchronous loader | Deferred loader | Loader saving | Synchronous drain | Deferred drain | Drain saving |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Principal inline | 26,877.8 ms | 21,991.8 ms | 4,886.0 ms | 38,930.5 ms | 37,626.2 ms | 1,304.3 ms |
| Pacific inline | 17,092.2 ms | 13,967.4 ms | 3,124.8 ms | 24,011.5 ms | 23,322.6 ms | 688.9 ms |
| Blackstone inline | 7,278.3 ms | 6,042.0 ms | 1,236.3 ms | 12,898.0 ms | 12,055.1 ms | 842.9 ms |

The loader savings are 18.2%, 18.3%, and 17.0%, respectively. Drain savings
are 3.4%, 2.9%, and 6.5%.

Raw result:
`results/b2a4db12-vs-8bb09697-full.json`.

## Responsiveness

| Fixture | Synchronous p95 frame gap | Deferred p95 frame gap | Synchronous worst gap | Deferred worst gap | Deferred click handler |
| --- | ---: | ---: | ---: | ---: | ---: |
| Principal inline | 16.7 ms | 50.0 ms | 1,666.7 ms | 1,750.0 ms | 7.8 ms |
| Pacific inline | 16.7 ms | 50.0 ms | 949.9 ms | 866.6 ms | 5.6 ms |
| Blackstone inline | 16.7 ms | 33.2 ms | 900.0 ms | 900.1 ms | 3.8 ms |

Deferral adds moderate frame gaps but does not introduce a new worst-case
multi-second stall. The worst gaps appear in both arms and remain attributable
to shared post-load processing. The highlight-button handler remains below
8 ms.

## Direct branch comparison

The requested `b2a4db12` versus `bc9c73da` pair also favors the deferred
branch:

| Fixture | Additional loader saving | Drain saving |
| --- | ---: | ---: |
| Principal inline | 4,890.4 ms | 1,125.0 ms |
| Pacific inline | 3,351.6 ms | 380.4 ms |
| Blackstone inline | 1,264.8 ms | 922.8 ms |

Use this result to compare the two published branch heads, but use the isolated
parent comparison above to attribute the result to deferral.

Raw result:
`results/b2a4db12-vs-bc9c73da-full.json`.

## Protocol

- Used the packaged Principal, Pacific, and Blackstone inline reports.
- Built a development bundle for every exact commit.
- Loaded all arms with review, search-on-startup, and highlight-on-startup
  enabled.
- Alternated arm order over five runs.
- Recorded loader removal externally with a direct-child mutation observer.
- Recorded drain when viewer post-processing and inspector search indexing
  were both complete.
- Recorded animation-frame gaps after loader removal.
- Clicked the untagged-number highlight button after the loader-visible frame.
- Used the local Chrome channel headlessly with no CPU throttling.

The first run was retained. Comparisons are same-session pairs. Do not combine
absolute timings from separate pair sessions to create a new delta.

## Superseded recommendation

The earlier recommendation was to keep deferral. The corrected comparison
above replaces that recommendation.
