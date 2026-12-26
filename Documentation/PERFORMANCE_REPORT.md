# Performance Report & Hardware Telemetry

## Audited Dev Machine Baseline (Milestone 0)
- **CPU:** AMD Ryzen 7 7435HS (8 Cores / 16 Threads)
- **System RAM:** 22 GiB total (~12 GiB available)
- **GPU:** NVIDIA GeForce RTX 4050 Laptop GPU (`6141 MiB` VRAM total, `5121 MiB` free at idle, Driver `620.73.04`)
- **Storage:** NVMe (`/mnt/F22E7F652E7F21B1/gta2`, `68 GB` free of `301 GB`)

## Configured 4-Tier Scalability Budgets (`UEProject/Config/DefaultScalability.ini`)
- **Low / Laptop Dev (`6–8 GB VRAM`, `16–24 GB RAM`):** 1080p TSR Performance (`r.ScreenPercentage=67`), `r.Streaming.PoolSize=2048`, `r.Nanite.Streaming.StreamingPoolSize=1280`
- **Medium (`8–12 GB VRAM`, `32 GB RAM`):** 1080p TSR Quality (`r.ScreenPercentage=75`), Software Lumen, `r.Streaming.PoolSize=2560`, `r.Nanite.Streaming.StreamingPoolSize=1536`
- **High / Target Production (`16 GB VRAM`, `64 GB RAM`):** 1440p (`r.ScreenPercentage=85`), `r.Streaming.PoolSize=4096`, `r.Nanite.Streaming.StreamingPoolSize=2560`
- **Ultra / Capture (`24–32 GB VRAM`, `64–128 GB RAM`):** 4K (`r.ScreenPercentage=100`), `r.Streaming.PoolSize=8192`, `r.Nanite.Streaming.StreamingPoolSize=4096`

## Milestone Telemetry Log

| Milestone / Tier | Scalability Tier | Avg FPS | 1% Low FPS | Peak VRAM (MiB) | Peak RAM (GiB) | Active WP Cells | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| M0 Baseline | — | — | — | 1020 (idle) | 10.0 used | 0 / 414 | Audited |
| M5 Release QA | Low / Medium / High / Ultra | `PENDING_UE5_LAUNCH` | `PENDING_UE5_LAUNCH` | `PENDING_UE5_LAUNCH` | `PENDING_UE5_LAUNCH` | `PENDING_UE5_LAUNCH` | Requires live UE 5.8 PIE |
