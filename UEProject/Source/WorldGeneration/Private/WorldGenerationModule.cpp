#include "WorldGenerationModule.h"

DEFINE_LOG_CATEGORY(LogWorldGeneration);

void FWorldGenerationModule::StartupModule()
{
    UE_LOG(LogWorldGeneration, Log, TEXT("WorldGeneration initialized (23x18 WP grid, 256m cells, 768m streaming)."));
}

void FWorldGenerationModule::ShutdownModule()
{
}

IMPLEMENT_MODULE(FWorldGenerationModule, WorldGeneration)
