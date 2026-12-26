#include "EnvironmentAssetsModule.h"

DEFINE_LOG_CATEGORY(LogEnvironmentAssets);

void FEnvironmentAssetsModule::StartupModule()
{
    UE_LOG(LogEnvironmentAssets, Log, TEXT("EnvironmentAssets module initialized (Kathmandu district kits & NEA utility corridors)."));
}

void FEnvironmentAssetsModule::ShutdownModule()
{
}

IMPLEMENT_MODULE(FEnvironmentAssetsModule, EnvironmentAssets)
