#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "GeospatialOriginSubsystem.h"
#include "EraToggleLandmarkActor.generated.h"

UCLASS()
class LANDMARKASSETS_API AEraToggleLandmarkActor : public AActor
{
    GENERATED_BODY()

public:
    AEraToggleLandmarkActor();

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Kathmandu|Era")
    TObjectPtr<USceneComponent> RootScene;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Kathmandu|Era")
    TObjectPtr<UStaticMeshComponent> ClassicPreSept2025Mesh;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Kathmandu|Era")
    TObjectPtr<UStaticMeshComponent> Contemporary2026PostFireMesh;

    UFUNCTION(BlueprintCallable, Category = "Kathmandu|Era")
    void ApplyEraState(EKathmanduEraState EraState);

protected:
    virtual void BeginPlay() override;
};
