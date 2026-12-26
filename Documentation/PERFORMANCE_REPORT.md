# Performance Report & Hardware Telemetry

## Audited Dev Machine Baseline (Milestone 0)
- **CPU:** AMD Ryzen 7 7435HS (8 Cores / 16 Threads)
- **System RAM:** 22 GiB total (~12 GiB available)
- **GPU:** NVIDIA GeForce RTX 4050 Laptop GPU (`6141 MiB` VRAM total, `5121 MiB` free at idle, Driver `620.73.04`)
- **Storage:** NVMe (`/mnt/F22E7F652E7F21B1/gta2`, `68 GB` free of `301 GB`)
- **Recommended Default Dev Scalability Tier:** **Medium** (Nanite streaming pool capped <= 1536 MB, Texture streaming pool <= 2048 MB, TSR/DLSS Balanced, Software Lumen without Detail Tracing to stay safely within 6 GB VRAM)

## Milestone Telemetry Log

| Milestone | Scalability Tier | Avg FPS | 1% Low FPS | Peak VRAM (MiB) | Peak RAM (GiB) | Active WP Cells | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| M0 Baseline | — | — | — | 1020 (desktop idle) | 10.0 used | 0 / 414 | Hardware audit complete |
