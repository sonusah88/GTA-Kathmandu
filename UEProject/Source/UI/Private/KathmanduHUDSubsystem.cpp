#include "KathmanduHUDSubsystem.h"

FVector2D UKathmanduHUDSubsystem::WorldCmToNormalizedMinimapUV(const FVector& WorldPosCm) const
{
    // Map 23x18 WP extent (588800 cm x 460800 cm) anchored at West=-260295 cm, North=-279991 cm to [0..1]
    const float U = static_cast<float>((WorldPosCm.X + 260295.0) / 588800.0);
    const float V = static_cast<float>((WorldPosCm.Y + 279991.0) / 460800.0);
    return FVector2D(FMath::Clamp(U, 0.0f, 1.0f), FMath::Clamp(V, 0.0f, 1.0f));
}

void UKathmanduHUDSubsystem::RequestEraToggle(EKathmanduEraState NewEra)
{
    if (const UWorld* World = GetWorld())
    {
        if (UGeospatialOriginSubsystem* Geo = World->GetSubsystem<UGeospatialOriginSubsystem>())
        {
            Geo->SetEraState(NewEra);
        }
    }
}

void UKathmanduHUDSubsystem::RequestWeatherChange(EKathmanduWeatherPreset Preset, float LocalHour24)
{
    if (const UWorld* World = GetWorld())
    {
        if (UKathmanduAtmosphereSubsystem* Atmo = World->GetSubsystem<UKathmanduAtmosphereSubsystem>())
        {
            Atmo->ApplyWeatherPreset(Preset, LocalHour24);
        }
    }
}
