# Benchmark fixtures

These files are compressed, generated iXBRL Viewer reports used by the startup
performance campaign. The reports are self-contained except for
`ixbrlviewer.dev.js`, which the benchmark server supplies from each measured
checkout.

No Arelle package installation or source-filing download is required to run the
benchmark.

| Fixture | Expanded bytes | Expanded SHA-256 | Compressed SHA-256 |
| --- | ---: | --- | --- |
| `principal--inline.html.gz` | 266,586,706 | `fe4792eb5e62a48577c1fcfde63830d8b01d0f431275e231ec5c60aaf25c9af1` | `6e2977d872ab6f72240f04d8fa83fefa31b4b177ff967b59a3356d68b7a6c34a` |
| `pacific--inline.html.gz` | 152,120,011 | `fa006608844da219ed7a160b4dd8dd5dba7fc41f02348fee1379ccbe352be93f` | `a8c640a960b7d4b8503b4fe32ba7ca42c1bb4d28da296b0e41addba2b253a403` |
| `blackstone--inline.html.gz` | 65,751,910 | `4ea50e11cbf6353d58d6d6f7dc761dd69298b8a669d15abaef6c324b7d838ea9` | `f36f9c0281479593978ada4d802fe1057ce50a66237eaca62ee0f687601bc38a` |

The files were generated locally with Arelle and the iXBRL Viewer plugin for
the `startup-evidence-repin` campaign. Their script references were repointed
to `ixbrlviewer.dev.js` before hashing. Before measuring, the harness expands
the selected files under the system temporary directory. It removes those
copies when the run ends.
