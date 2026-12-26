#include "KathmanduRHDVehiclePawn.h"
#include "ChaosWheeledVehicleMovementComponent.h"

AKathmanduRHDVehiclePawn::AKathmanduRHDVehiclePawn()
{
    PrimaryActorTick.bCanEverTick = true;
}

float AKathmanduRHDVehiclePawn::GetForwardSpeedKmh() const
{
    if (const UChaosVehicleMovementComponent* Move = GetVehicleMovementComponent())
    {
        return FMath::Abs(Move->GetForwardSpeed()) * 0.036f;
    }
    return 0.0f;
}

bool AKathmanduRHDVehiclePawn::IsValidRHDConfiguration() const
{
    if (WheelCount >= 4)
    {
        return DriverSeatOffsetCm.Y > 0.0f;
    }
    return WheelCount == 3 && DriverSeatOffsetCm.Y >= 0.0f;
}
