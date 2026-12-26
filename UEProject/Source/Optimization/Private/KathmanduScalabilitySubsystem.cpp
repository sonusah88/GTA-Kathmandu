#include "KathmanduScalabilitySubsystem.h"
#include "HAL/IConsoleManager.h"

void UKathmanduScalabilitySubsystem::ApplyHardwareTier(EKathmanduScalabilityTier Tier)
{
    int32 TexPoolMB = 2048;
    int32 NanitePoolMB = 1536;
    switch (Tier)
    {
    case EKathmanduScalabilityTier::Low_6GB_Dev:
        TexPoolMB = 2048;
        NanitePoolMB = 1280;
        break;
    case EKathmanduScalabilityTier::Medium_8_12GB:
        TexPoolMB = 2560;
        NanitePoolMB = 1536;
        break;
    case EKathmanduScalabilityTier::High_16GB_Prod:
        TexPoolMB = 4096;
        NanitePoolMB = 2560;
        break;
    case EKathmanduScalabilityTier::Ultra_24GB_Capture:
        TexPoolMB = 8192;
        NanitePoolMB = 4096;
        break;
    }
    if (IConsoleVariable* PoolVar = IConsoleManager::Get().FindConsoleVariable(TEXT("r.Streaming.PoolSize")))
    {
        PoolVar->Set(TexPoolMB);
    }
    if (IConsoleVariable* NaniteVar = IConsoleManager::Get().FindConsoleVariable(TEXT("r.Nanite.Streaming.StreamingPoolSize")))
    {
        NaniteVar->Set(NanitePoolMB);
    }
}
