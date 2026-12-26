#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "KathmanduMetaSoundDirector.generated.h"

UENUM(BlueprintType)
enum class EKathmanduAudioZone : uint8
{
    UrbanNoHornArterial,
    ChowkTransitHub,
    PashupatinathSanctuary,
    TIAApproachCorridor
};

UCLASS()
class AUDIOSYSTEMS_API UKathmanduMetaSoundDirector : public UWorldSubsystem
{
    GENERATED_BODY()

public:
    // Post-April 14, 2017 Kathmandu Valley "No Horn" policy discipline
    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Kathmandu|Audio")
    float BaselineHornProbability = 0.015f;

    UFUNCTION(BlueprintCallable, Category = "Kathmandu|Audio")
    void SetActiveAudioZone(EKathmanduAudioZone Zone, bool bGangaAaratiActive);

    UFUNCTION(BlueprintPure, Category = "Kathmandu|Audio")
    float ComputeJetDopplerPitchScale(float RadialVelocityMetersPerSec) const;
};
