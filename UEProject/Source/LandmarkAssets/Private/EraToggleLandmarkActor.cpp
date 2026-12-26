#include "EraToggleLandmarkActor.h"
#include "Components/StaticMeshComponent.h"

AEraToggleLandmarkActor::AEraToggleLandmarkActor()
{
    PrimaryActorTick.bCanEverTick = false;
    RootScene = CreateDefaultSubobject<USceneComponent>(TEXT("RootScene"));
    SetRootComponent(RootScene);

    ClassicPreSept2025Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("ClassicPreSept2025Mesh"));
    ClassicPreSept2025Mesh->SetupAttachment(RootScene);

    Contemporary2026PostFireMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Contemporary2026PostFireMesh"));
    Contemporary2026PostFireMesh->SetupAttachment(RootScene);
}

void AEraToggleLandmarkActor::BeginPlay()
{
    Super::BeginPlay();
    if (const UWorld* World = GetWorld())
    {
        if (const UGeospatialOriginSubsystem* Geo = World->GetSubsystem<UGeospatialOriginSubsystem>())
        {
            ApplyEraState(Geo->GetEraState());
            return;
        }
    }
    ApplyEraState(EKathmanduEraState::ClassicIntact_PreSept2025);
}

void AEraToggleLandmarkActor::ApplyEraState(EKathmanduEraState EraState)
{
    const bool bClassic = (EraState == EKathmanduEraState::ClassicIntact_PreSept2025);
    ClassicPreSept2025Mesh->SetVisibility(bClassic, true);
    ClassicPreSept2025Mesh->SetCollisionEnabled(bClassic ? ECollisionEnabled::QueryAndPhysics : ECollisionEnabled::NoCollision);

    Contemporary2026PostFireMesh->SetVisibility(!bClassic, true);
    Contemporary2026PostFireMesh->SetCollisionEnabled(!bClassic ? ECollisionEnabled::QueryAndPhysics : ECollisionEnabled::NoCollision);
}
