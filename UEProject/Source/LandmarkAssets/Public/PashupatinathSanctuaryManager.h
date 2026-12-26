#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "PashupatinathSanctuaryManager.generated.h"

UCLASS()
class LANDMARKASSETS_API APashupatinathSanctuaryManager : public AActor
{
    GENERATED_BODY()

public:
    APashupatinathSanctuaryManager();

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Kathmandu|Heritage")
    bool bEnforceCulturalRespectZones = true;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Kathmandu|Heritage")
    float GangaAaratiStartHour24 = 18.0f;

    UFUNCTION(BlueprintPure, Category = "Kathmandu|Heritage")
    bool IsGangaAaratiActive(float LocalTimeHour24) const;

    UFUNCTION(BlueprintPure, Category = "Kathmandu|Heritage")
    bool IsCombatAllowedInPrecinct() const { return false; }
};
