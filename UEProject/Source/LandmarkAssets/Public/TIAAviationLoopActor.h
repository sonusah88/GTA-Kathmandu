#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "TIAAviationLoopActor.generated.h"

UENUM(BlueprintType)
enum class ETIAAircraftClass : uint8
{
    NarrowBodyJet,
    WideBodyJet,
    DomesticTurboprop,
    MountainHelicopter
};

UCLASS()
class LANDMARKASSETS_API ATIAAviationLoopActor : public AActor
{
    GENERATED_BODY()

public:
    ATIAAviationLoopActor();

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Kathmandu|TIA")
    ETIAAircraftClass AircraftClass = ETIAAircraftClass::NarrowBodyJet;

    // Runway 02/20 axis: 022 deg bearing, 3 deg PAPI glidepath
    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Kathmandu|TIA")
    float RunwayBearingDeg = 22.0f;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Kathmandu|TIA")
    float GlideSlopeDeg = 3.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Kathmandu|TIA")
    float ApproachSpeedKts = 138.0f;

    UFUNCTION(BlueprintPure, Category = "Kathmandu|TIA")
    FVector ComputeApproachPositionCm(float DistanceFromRwy02ThrM) const;
};
