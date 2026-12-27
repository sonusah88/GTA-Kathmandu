---
name: ktm-vehicle-model-asset-pipeline
description: Finds, license-checks, imports and validates detailed vehicle meshes, interiors, wheel assets, rigs and animations for Kathmandu traffic, with special attention to the player Scorpio and local public transport. Use for vehicle model assets; for traffic AI and lane routing use the traffic simulation skill.
---

# Vehicle Model Asset Pipeline

## Acquisition rules
Use a manufacturer-authorized or properly licensed model when available. A downloaded model must include rights for the intended game distribution. Do not infer that a manufacturer photo or CAD preview grants 3D model rights. If no suitable model exists, create an original inspired model and clearly document its status.

## Technical checks
- Real dimensions and scale.
- Correct origin and orientation.
- Separate body and wheel components.
- Wheel pivots and axle positions.
- RHD interior where required.
- Material slots for paint, glass, rubber, lights and interior.
- LODs and collision.
- Rigging and animation compatibility.
- Texture dependencies.

## Physics integration boundary
This skill prepares the mesh and rig only. It does not invent suspension, torque or tire parameters. Hand the model to the project's vehicle physics engineer for Chaos configuration and measured tuning.

## Outputs
Save raw model provenance, model import report, wheel/socket map, collision status, material list and preview screenshots.
