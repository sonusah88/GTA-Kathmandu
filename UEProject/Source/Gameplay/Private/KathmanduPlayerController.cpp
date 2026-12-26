#include "KathmanduPlayerController.h"
#include "EngineUtils.h"
#include "KathmanduRHDVehiclePawn.h"

bool AKathmanduPlayerController::TryEnterNearestRHDVehicle(float MaxDistanceCm)
{
    APawn* CurrentPawn = GetPawn();
    if (!CurrentPawn || Cast<AKathmanduRHDVehiclePawn>(CurrentPawn))
    {
        return false;
    }

    AKathmanduRHDVehiclePawn* Closest = nullptr;
    float BestDistSq = MaxDistanceCm * MaxDistanceCm;
    const FVector Origin = CurrentPawn->GetActorLocation();

    for (TActorIterator<AKathmanduRHDVehiclePawn> It(GetWorld()); It; ++It)
    {
        const float DistSq = FVector::DistSquared(Origin, It->GetActorLocation());
        if (DistSq < BestDistSq)
        {
            BestDistSq = DistSq;
            Closest = *It;
        }
    }
    if (!Closest)
    {
        return false;
    }

    CachedOnFootPawn = CurrentPawn;
    CurrentPawn->SetActorHiddenInGame(true);
    CurrentPawn->SetActorEnableCollision(false);
    Possess(Closest);
    return true;
}

void AKathmanduPlayerController::ExitCurrentVehicleToLeftSidewalk()
{
    AKathmanduRHDVehiclePawn* Vehicle = Cast<AKathmanduRHDVehiclePawn>(GetPawn());
    if (!Vehicle || !CachedOnFootPawn)
    {
        return;
    }
    // Exit to right-hand driver door (+RightVector * 180 cm)
    const FVector ExitLoc = Vehicle->GetActorLocation() + Vehicle->GetActorRightVector() * 180.0f;
    CachedOnFootPawn->SetActorLocation(ExitLoc);
    CachedOnFootPawn->SetActorHiddenInGame(false);
    CachedOnFootPawn->SetActorEnableCollision(true);
    Possess(CachedOnFootPawn);
}

void AKathmanduPlayerController::ToggleCockpitCamera()
{
    bFirstPersonCockpitCamera = !bFirstPersonCockpitCamera;
}
