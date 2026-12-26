#include "LandmarkAssetsModule.h"

DEFINE_LOG_CATEGORY(LogLandmarkAssets);

void FLandmarkAssetsModule::StartupModule()
{
    UE_LOG(LogLandmarkAssets, Log, TEXT("LandmarkAssets module initialized (BICC/Singha Durbar Era Toggle & hero meshes)."));
}

void FLandmarkAssetsModule::ShutdownModule()
{
}

IMPLEMENT_MODULE(FLandmarkAssetsModule, LandmarkAssets)
