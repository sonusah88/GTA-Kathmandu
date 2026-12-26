#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "KathmanduGameMode.generated.h"

UCLASS()
class GAMEPLAY_API AKathmanduGameMode : public AGameModeBase
{
    GENERATED_BODY()

public:
    AKathmanduGameMode();

    // Default First Playable Spawn Zone: Koteshwor Chowk (+1315.0, -1323.1, +12.0 m)
    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Kathmandu|Spawn")
    FVector DefaultSpawnUE5Cm = FVector(131495.0f, 132309.0f, 1250.0f);
};
