# Release benchmarks

The [benchmark workflow](../../.github/workflows/release-benchmarks.yml) handles published releases and manual runs. The tag publisher calls it after publication because events created with the default GitHub token do not start another release workflow. The report measures the checked-out source with nativekv and the committed embedded assets. Its checksum describes the benchmark executable. The release remains published if measurement later fails.

| Workload | Coverage |
| --- | --- |
| Storage | Driver and publishing contracts, then BenchmarkStore for 9 engines, 500 records, 3 × 100 reads and updates with allocation statistics |
| Heavy | SQLite, redb, LMDB and PostgreSQL in isolated jobs. 10,000 posts and 5,000 photos per engine, 3 restarts, 7 scenarios per round including both 10,000-reader bursts |
| Steady | The same 4 engines on fresh databases, 10,000 posts and 200 photos, 120 s warmup and 900 s measured at 50 reads/s and one write per 5 s |
| Mobile | 8 clean Chromium contexts on each of the 8 HTTP fixtures. JS bytes, LCP, CLS and INP |
| SQLite diagnostics | Additional route timings, transfer sizes, feed growth, mobile profile and 18 throttled page visits, six login-to-editor runs, manual and automatic scrolling through 1,000 posts and three search rounds on 10k and 100k posts |

Select a build from [release runs on GitHub Actions](https://github.com/sametcn99/th0ughts/actions/workflows/release.yml?query=event%3Apush) and open **Summary**. The report job publishes the full Markdown there, including individual measurements, limits, missing samples and reproduction details. Manual runs show the same report in their own **Summary**.

The matrix continues after individual failures. Per-job JSON files last 3 days. The final `release-benchmarks-<sha>-<attempt>` artifact contains `benchmarks.md` for 30 days. Missing expected samples, failed budgets or failed jobs mark the report incomplete. No database, token, browser profile or full stdout stream belongs in the artifact. All database services are ephemeral and bound to the runner loopback interface.

## Local rehearsal

First run [the local audit](../audit/README.md). Rust, Cargo, objcopy and enough disk space for the image fixture are also required. Each burst can use more than 10,000 sockets. Run this on an idle Linux host.

```sh
node scripts/audit/run.ts smoke
```

The rehearsal covers five file-backed stores and three HTTP engines. It keeps all three heavy rounds, shortens the sustained run to 2 s warmup plus 10 s measured, and excludes external databases. It creates `.audit/smoke/benchmarks.md` and refreshes the HTML reports. Rebuild the Markdown alone with `node scripts/benchmarks/report.ts --smoke`. The rehearsal does not trigger GitHub Actions.

CPU affinity, host caches and runner capacity vary across machines. Compare only like-for-like measurements.
