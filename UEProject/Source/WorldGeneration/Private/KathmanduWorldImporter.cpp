#include "KathmanduWorldImporter.h"

AKathmanduWorldImporter::AKathmanduWorldImporter()
{
    PrimaryActorTick.bCanEverTick = false;
}

FIntPoint AKathmanduWorldImporter::GetGridCellForWorldPosition(const FVector& WorldPosCm) const
{
    // West edge: 333300 m -> dE = -2602.95 m -> -260295 cm; North edge: 3066808 m -> dN = +2799.91 m -> -279991 cm
    const float LocalX = static_cast<float>(WorldPosCm.X + 260295.0);
    const float LocalY = static_cast<float>(WorldPosCm.Y + 279991.0);
    const int32 Col = FMath::Clamp(FMath::FloorToInt(LocalX / GridSpec.CellSizeCm), 0, GridSpec.GridCols - 1);
    const int32 Row = FMath::Clamp(FMath::FloorToInt(LocalY / GridSpec.CellSizeCm), 0, GridSpec.GridRows - 1);
    return FIntPoint(Col, Row);
}
