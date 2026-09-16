# Untagged optimization and deferral comparison

## Question

Does the optimized synchronous walk make post-load deferral unnecessary?

## Answer

No. The synchronous optimizations are valuable, but a large blocking walk
remains on Principal and Pacific. Deferral still removes 3.12 to 4.89 seconds
from their loader window after controlling for the stack rewrite. It removes
1.24 seconds on Blackstone.

The isolated deferral arm also finishes the complete drain sooner on all three
reports. The cost is lower frame cadence while background preparation runs.
Principal and Pacific move from a p95 frame gap of about 16.7 ms to 50 ms.

Use `perf/optimize-and-defer-untagged-walk` if the product accepts that
temporary frame-cadence cost in exchange for earlier interaction. Use
`perf/optimize-untagged-walk` only if avoiding that temporary background
frame-cadence reduction matters more than removing several seconds from the
loader.

## Arms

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

## Recommendation

Keep deferral. Optimization alone cuts the walk substantially, but the isolated
deferral savings remain far above the campaign floors on every measured report.

The open product decision is no longer whether deferral has a measurable
startup benefit. It does. The remaining question is whether a temporary 33 to
50 ms p95 frame gap during background preparation is acceptable.

Before opening an upstream pull request, rebase the chosen branch onto current
upstream `master` and rerun the isolated pair. These branches use fork master
`4146ac99` as their base.
