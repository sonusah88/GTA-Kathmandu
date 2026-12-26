#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "KathmanduWorldImporter.generated.h"

USTRUCT(BlueprintType)
struct FWorldPartitionGridSpec
{
    GENERATED_BODY()

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Kathmandu|WorldPartition")
    int32 GridCols = 23;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Kathmandu|WorldPartition")
    int32 GridRows = 18;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Kathmandu|WorldPartition")
    float CellSizeCm = 25600.0f;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Kathmandu|WorldPartition")
    float LoadingRangeCm = 76800.0f;
};

UCLASS()
class WORLDGENERATION_API AKathmanduWorldImporter : public AActor
{
    GENERATED_BODY()

public:
    AKathmanduWorldImporter();

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "Kathmandu|WorldPartition")
    FWorldPartitionGridSpec GridSpec;

    UFUNCTION(BlueprintPure, Category = "Kathmandu|WorldPartition")
    FIntPoint GetGridCellForWorldPosition(const FVector& WorldPosCm) const;
};
