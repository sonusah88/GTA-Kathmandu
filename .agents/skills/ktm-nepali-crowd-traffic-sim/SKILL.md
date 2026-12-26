---
name: ktm-nepali-crowd-traffic-sim
description: >-
  Builds Left-Hand Traffic (LHT) ZoneGraph lanes, clockwise chowk roundabouts,
  2-wheeler-heavy MassTraffic AI, Traffic Police chowk controllers, and
  MassCrowd Nepali pedestrians/vendors/pilgrims. Do not use for player
  Chaos Vehicle suspension or RHD cockpit tuning (use
  ktm-vehicle-physics-engineer).
---

# Kathmandu Nepali Crowd & Traffic Simulation

## Left-Hand Traffic (LHT) Rules
- All `ZoneGraph` lanes MUST orient to **Left-Hand Traffic** (`+forward` lane on the left side of the road centerline).
- All major roundabouts (**Maitighar Mandala**, **Tinkune**, **New Baneshwor**, **Gaushala**) MUST circulate **clockwise** when viewed from `+Z` (top-down).
- Validate exported ZoneGraph lane nodes using [validate_lht_zonegraph.py](./scripts/validate_lht_zonegraph.py).

## Traffic & Crowd Composition
1. **2-Wheeler-Heavy MassTraffic Mix:**
   - Motorcycles/scooters (~55% fleet share), taxis/compact cars (~25%), microbuses/tempos (~12%), Sajha buses & trucks (~8%) (`APPROXIMATE` urban mix).
   - Enable narrow-lane filtering tags for 2-wheelers without clipping sidewalk curbs.
2. **Traffic Police Chowk Controllers:**
   - Place uniformed Kathmandu Traffic Police AI controllers at Maitighar, New Baneshwor, Tinkune, and Koteshwor to drive wave-based intersection phase overrides during peak congestion.
3. **MassCrowd Nepali Pedestrians & Cultural Zones:**
   - Spawn commuters, street vendors (boundary-safe sidewalk zones), and Pashupatinath pilgrims (`MassCrowd` smart-object slots).
   - Enforce exclusion zones at Pashupatinath inner sanctum and Arya Ghat cremation platforms.
