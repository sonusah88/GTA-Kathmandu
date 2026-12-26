#pragma once

#include "CoreMinimal.h"
#include "WheeledVehiclePawn.h"
#include "KathmanduRHDVehiclePawn.generated.h"

UENUM(BlueprintType)
enum class EKathmanduVehicleArchetype : uint8
{
    ScorpioClassic_W110,
    ScorpioN_Z101,
    SajhaYatayat_EV_9m,
    SajhaYatayat_Diesel_12m,
    NepalYatayat_Minibus,
    SafaTempo_3W_EV,
    CompactTaxi_RHD
};

UCLASS()
class VEHICLESYSTEMS_API AKathmanduRHDVehiclePawn : public AWheeledVehiclePawn
{
    GENERATED_BODY()

public:
    AKathmanduRHDVehiclePawn();

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Kathmandu|Vehicle")
    EKathmanduVehicleArchetype Archetype = EKathmanduVehicleArchetype::ScorpioClassic_W110;

    // RHD driver seat offset in vehicle local cm (+Y = Right side in UE5; 0.0 for centered 3W handlebar)
    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Kathmandu|RHD")
    FVector DriverSeatOffsetCm = FVector(22.0f, 42.0f, 116.0f);

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Kathmandu|Vehicle")
    int32 WheelCount = 4;

    UFUNCTION(BlueprintPure, Category = "Kathmandu|Vehicle")
    float GetForwardSpeedKmh() const;

    UFUNCTION(BlueprintPure, Category = "Kathmandu|RHD")
    bool IsValidRHDConfiguration() const;
};
