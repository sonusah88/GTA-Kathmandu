#include "KathmanduZoneGraphSubsystem.h"

bool UKathmanduZoneGraphSubsystem::IsRoundaboutLoopClockwiseUE5(const TArray<FVector2D>& LoopPointsCm)
{
    if (LoopPointsCm.Num() < 3)
    {
        return false;
    }
    double SignedArea2 = 0.0;
    for (int32 i = 0; i < LoopPointsCm.Num(); ++i)
    {
        const FVector2D& P1 = LoopPointsCm[i];
        const FVector2D& P2 = LoopPointsCm[(i + 1) % LoopPointsCm.Num()];
        SignedArea2 += (static_cast<double>(P1.X) * P2.Y) - (static_cast<double>(P2.X) * P1.Y);
    }
    // UE5 +X East, +Y South: top-down clockwise circulation yields positive signed area
    return SignedArea2 > 0.0;
}

void UKathmanduZoneGraphSubsystem::SetChowkSignalOverride(FName ChowkId, EChowkSignalOverride OverrideState)
{
    ChowkOverrides.Add(ChowkId, OverrideState);
}

EChowkSignalOverride UKathmanduZoneGraphSubsystem::GetChowkSignalOverride(FName ChowkId) const
{
    if (const EChowkSignalOverride* Found = ChowkOverrides.Find(ChowkId))
    {
        return *Found;
    }
    return EChowkSignalOverride::AutomatedSignal;
}
