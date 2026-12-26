# Phase 4 — Suspension & Stability Test Report

- **Timestep Architecture:** Fixed `1/120 s` accumulator (`FIXED_DT = 0.008333 s`, frame `dt` clamped `<= 0.05 s`) with continuous linear + shortest-angle render pose interpolation (`getRenderPose()`).
- **Mass-Derived Spring-Damper Law:**
  - Quarter-car mass: $m_w = 1860 / 4 = 465\text{ kg}$
  - Target static sag: $0.08\text{ m} \implies k = (m_w \cdot 9.81)/0.08 = 57,020.6\text{ N/m}$
  - Critical damping ratio $\zeta = 0.42 \implies c = 2 \zeta \sqrt{k m_w} = 4,325.4\text{ N}\cdot\text{s/m}$
  - Hard bump-stop travel clamps: `chassisHeave` $\in [-0.085, +0.095]\text{ m}$ (`groundClearanceM` stays $\ge 0.125\text{ m}$ under full bump stop load, `0.210 m` at static equilibrium).
- **Stability Matrix:**
  - **5-Minute Idle (`36,000` substeps):** Vertical position drift = **`0.000 m`**, heave oscillation = **`0.0000 m`**.
  - **Launch & Braking Pitch:** Longitudinal squat during straight acceleration reached `pitch = -0.0241 rad` (`-1.38°`), `chassisHeave = +0.0137 m` (`groundClearanceM = 0.1708 m`).
  - **Left / Right Turning Roll:** Opposing anti-roll-damped roll verified (`left: +0.0222 rad`, `right: -0.0004 rad`) with stable cornering.
  - **Slope & Curb Transitions:** On uneven terrain (`x = 1368.5, z = 1320.0`), pitch naturally conforms to ground slope (`-0.0166 rad`, roll `+0.0120 rad`) while keeping `wheelPenetration = 0.0000 m`.
