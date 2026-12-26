#pragma once

#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "GeospatialOriginSubsystem.h"
#include "KathmanduAtmosphereSubsystem.h"
#include "KathmanduHUDSubsystem.generated.h"

UCLASS()
class UI_API UKathmanduHUDSubsystem : public UGameInstanceSubsystem
{
    GENERATED_BODY()

public:
    UFUNCTION(BlueprintPure, Category = "Kathmandu|Minimap")
    FVector2D WorldCmToNormalizedMinimapUV(const FVector& WorldPosCm) const;

    UFUNCTION(BlueprintCallable, Category = "Kathmandu|UX")
    void RequestEraToggle(EKathmanduEraState NewEra);

    UFUNCTION(BlueprintCallable, Category = "Kathmandu|UX")
    void RequestWeatherChange(EKathmanduWeatherPreset Preset, float LocalHour24);
};
