#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "KathmanduAtmosphereSubsystem.generated.h"

UENUM(BlueprintType)
enum class EKathmanduWeatherPreset : uint8
{
    CrispWinterMorning,
    ClearAfternoon,
    MorningValleyHaze,
    OvercastWinter,
    MonsoonRainstorm,
    GoldenHourSunset,
    NighttimeUrbanTIA
};

UCLASS()
class WEATHERSYSTEMS_API UKathmanduAtmosphereSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    static constexpr float ValleyElevationMeters = 1340.0f;

    UFUNCTION(BlueprintCallable, Category = "Kathmandu|Weather")
    void ApplyWeatherPreset(EKathmanduWeatherPreset Preset, float LocalHour24);

    UFUNCTION(BlueprintPure, Category = "Kathmandu|Weather")
    EKathmanduWeatherPreset GetCurrentPreset() const { return CurrentPreset; }

private:
    UPROPERTY(VisibleAnywhere, Category = "Kathmandu|Weather")
    EKathmanduWeatherPreset CurrentPreset = EKathmanduWeatherPreset::CrispWinterMorning;
};
