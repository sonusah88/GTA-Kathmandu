#pragma once

#include "CoreMinimal.h"
#include "Engine/DataAsset.h"
#include "KathmanduTrafficConfig.generated.h"

USTRUCT(BlueprintType)
struct FTrafficMixShare
{
    GENERATED_BODY()

    // Provisional values tagged APPROXIMATE until live /browser Street View calibration
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Kathmandu|Traffic")
    float TwoWheelerShare = 0.55f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Kathmandu|Traffic")
    float TaxiAndPrivateCarShare = 0.25f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Kathmandu|Traffic")
    float MicrobusAndSafaTempoShare = 0.12f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Kathmandu|Traffic")
    float SajhaBusAndTruckShare = 0.08f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Kathmandu|Traffic")
    bool bTwoWheelerLaneFilteringEnabled = true;
};

UCLASS(BlueprintType)
class TRAFFICAI_API UKathmanduTrafficConfig : public UDataAsset
{
    GENERATED_BODY()

public:
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Kathmandu|Traffic")
    FTrafficMixShare DefaultValleyMix;
};
