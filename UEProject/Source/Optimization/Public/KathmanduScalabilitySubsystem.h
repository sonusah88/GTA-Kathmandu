#pragma once

#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "KathmanduScalabilitySubsystem.generated.h"

UENUM(BlueprintType)
enum class EKathmanduScalabilityTier : uint8
{
    Low_6GB_Dev,
    Medium_8_12GB,
    High_16GB_Prod,
    Ultra_24GB_Capture
};

UCLASS()
class OPTIMIZATION_API UKathmanduScalabilitySubsystem : public UGameInstanceSubsystem
{
    GENERATED_BODY()

public:
    UFUNCTION(BlueprintCallable, Category = "Kathmandu|Optimization")
    void ApplyHardwareTier(EKathmanduScalabilityTier Tier);
};
