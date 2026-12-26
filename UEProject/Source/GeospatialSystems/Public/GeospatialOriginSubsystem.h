#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "GeospatialOriginSubsystem.generated.h"

UENUM(BlueprintType)
enum class EKathmanduEraState : uint8
{
    ClassicIntact_PreSept2025 UMETA(DisplayName = "Classic Intact (Pre-Sept 2025)"),
    Contemporary2026_PostFire UMETA(DisplayName = "2026 Contemporary Post-Fire State")
};

UCLASS()
class GEOSPATIALSYSTEMS_API UGeospatialOriginSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    static constexpr double OriginLatDeg = 27.69034;
    static constexpr double OriginLonDeg = 85.33590;
    static constexpr double OriginElevAMSL = 1308.0;
    static constexpr double OriginUTMEastingM = 335902.95;
    static constexpr double OriginUTMNorthingM = 3064008.09;

    UFUNCTION(BlueprintPure, Category = "Kathmandu|Geospatial")
    static FVector Utm45NToUE5Cm(double EastingM, double NorthingM, double ElevAMSL = 1308.0);

    UFUNCTION(BlueprintPure, Category = "Kathmandu|Geospatial")
    static void UE5CmToUtm45N(const FVector& WorldPosCm, double& OutEastingM, double& OutNorthingM, double& OutElevAMSL);

    UFUNCTION(BlueprintCallable, Category = "Kathmandu|Era")
    void SetEraState(EKathmanduEraState NewEraState);

    UFUNCTION(BlueprintPure, Category = "Kathmandu|Era")
    EKathmanduEraState GetEraState() const { return CurrentEraState; }

private:
    UPROPERTY(VisibleAnywhere, Category = "Kathmandu|Era")
    EKathmanduEraState CurrentEraState = EKathmanduEraState::ClassicIntact_PreSept2025;
};
