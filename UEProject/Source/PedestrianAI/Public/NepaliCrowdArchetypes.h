#pragma once

#include "CoreMinimal.h"
#include "Engine/DataAsset.h"
#include "NepaliCrowdArchetypes.generated.h"

UENUM(BlueprintType)
enum class ENepaliCrowdRole : uint8
{
    UrbanCommuter,
    CollegeStudent,
    ShopkeeperAndVendor,
    SajhaBusStaff,
    KathmanduTrafficPolice,
    AirportPassenger,
    HeritagePilgrim
};

UCLASS(BlueprintType)
class PEDESTRIANAI_API UNepaliCrowdArchetypes : public UDataAsset
{
    GENERATED_BODY()

public:
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Kathmandu|Crowd")
    TArray<ENepaliCrowdRole> ActiveRoles = {
        ENepaliCrowdRole::UrbanCommuter,
        ENepaliCrowdRole::CollegeStudent,
        ENepaliCrowdRole::ShopkeeperAndVendor,
        ENepaliCrowdRole::SajhaBusStaff,
        ENepaliCrowdRole::KathmanduTrafficPolice,
        ENepaliCrowdRole::AirportPassenger,
        ENepaliCrowdRole::HeritagePilgrim
    };
};
