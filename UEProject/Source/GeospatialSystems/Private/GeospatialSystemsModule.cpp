#include "GeospatialSystemsModule.h"

DEFINE_LOG_CATEGORY(LogGeospatialSystems);

void FGeospatialSystemsModule::StartupModule()
{
    UE_LOG(LogGeospatialSystems, Log, TEXT("GeospatialSystems initialized (EPSG:32645 locked at New Baneshwor)."));
}

void FGeospatialSystemsModule::ShutdownModule()
{
}

IMPLEMENT_MODULE(FGeospatialSystemsModule, GeospatialSystems)
