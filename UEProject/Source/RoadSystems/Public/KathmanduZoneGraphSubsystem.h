#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "KathmanduZoneGraphSubsystem.generated.h"

UENUM(BlueprintType)
enum class EChowkSignalOverride : uint8
{
    AutomatedSignal,
    TrafficPolice_StopAll,
    TrafficPolice_FlowEastWest,
    TrafficPolice_FlowNorthSouth
};

UCLASS()
class ROADSYSTEMS_API UKathmanduZoneGraphSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    static constexpr bool bLeftHandTraffic = true;

    UFUNCTION(BlueprintPure, Category = "Kathmandu|Roads")
    static bool IsRoundaboutLoopClockwiseUE5(const TArray<FVector2D>& LoopPointsCm);

    UFUNCTION(BlueprintCallable, Category = "Kathmandu|Roads")
    void SetChowkSignalOverride(FName ChowkId, EChowkSignalOverride OverrideState);

    UFUNCTION(BlueprintPure, Category = "Kathmandu|Roads")
    EChowkSignalOverride GetChowkSignalOverride(FName ChowkId) const;

private:
    UPROPERTY()
    TMap<FName, EChowkSignalOverride> ChowkOverrides;
};
