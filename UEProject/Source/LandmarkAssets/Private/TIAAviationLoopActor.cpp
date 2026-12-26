#include "TIAAviationLoopActor.h"

ATIAAviationLoopActor::ATIAAviationLoopActor()
{
    PrimaryActorTick.bCanEverTick = true;
}

FVector ATIAAviationLoopActor::ComputeApproachPositionCm(float DistanceFromRwy02ThrM) const
{
    // Southern Runway 02 final approach descends along 022 deg heading at 3 deg PAPI over Koteshwor/Tinkune
    const float Rad = FMath::DegreesToRadians(RunwayBearingDeg);
    const float GlideRad = FMath::DegreesToRadians(GlideSlopeDeg);
    const float HorzCm = DistanceFromRwy02ThrM * 100.0f;
    const float dX = -HorzCm * FMath::Sin(Rad);
    const float dY = HorzCm * FMath::Cos(Rad);
    const float dZ = HorzCm * FMath::Tan(GlideRad);
    // Anchored relative to RWY 02 THR (1316.9 m AMSL -> Z = +890 cm relative to Baneshwor 1308 m)
    return FVector(155241.0f + dX, 82625.0f + dY, 890.0f + dZ);
}
