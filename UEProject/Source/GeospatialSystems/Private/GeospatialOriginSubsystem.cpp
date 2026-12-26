#include "GeospatialOriginSubsystem.h"
#include "GeospatialSystemsModule.h"

FVector UGeospatialOriginSubsystem::Utm45NToUE5Cm(double EastingM, double NorthingM, double ElevAMSL)
{
    const double dE = EastingM - OriginUTMEastingM;
    const double dN = NorthingM - OriginUTMNorthingM;
    const double dZ = ElevAMSL - OriginElevAMSL;
    return FVector(dE * 100.0, -dN * 100.0, dZ * 100.0);
}

void UGeospatialOriginSubsystem::UE5CmToUtm45N(
    const FVector& WorldPosCm,
    double& OutEastingM,
    double& OutNorthingM,
    double& OutElevAMSL)
{
    OutEastingM = OriginUTMEastingM + (WorldPosCm.X / 100.0);
    OutNorthingM = OriginUTMNorthingM - (WorldPosCm.Y / 100.0);
    OutElevAMSL = OriginElevAMSL + (WorldPosCm.Z / 100.0);
}

void UGeospatialOriginSubsystem::SetEraState(EKathmanduEraState NewEraState)
{
    CurrentEraState = NewEraState;
    UE_LOG(LogGeospatialSystems, Log, TEXT("Kathmandu Era State switched to %d"), static_cast<int32>(NewEraState));
}
