#pragma once

#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "KathmanduPlayerController.generated.h"

class AKathmanduRHDVehiclePawn;

UCLASS()
class GAMEPLAY_API AKathmanduPlayerController : public APlayerController
{
    GENERATED_BODY()

public:
    UFUNCTION(BlueprintCallable, Category = "Kathmandu|Gameplay")
    bool TryEnterNearestRHDVehicle(float MaxDistanceCm = 350.0f);

    UFUNCTION(BlueprintCallable, Category = "Kathmandu|Gameplay")
    void ExitCurrentVehicleToLeftSidewalk();

    UFUNCTION(BlueprintCallable, Category = "Kathmandu|Camera")
    void ToggleCockpitCamera();

protected:
    UPROPERTY(BlueprintReadOnly, Category = "Kathmandu|Camera")
    bool bFirstPersonCockpitCamera = false;

    UPROPERTY()
    TObjectPtr<APawn> CachedOnFootPawn;
};
