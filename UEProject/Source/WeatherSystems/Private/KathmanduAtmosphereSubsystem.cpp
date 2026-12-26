#include "KathmanduAtmosphereSubsystem.h"

void UKathmanduAtmosphereSubsystem::ApplyWeatherPreset(EKathmanduWeatherPreset Preset, float LocalHour24)
{
    CurrentPreset = Preset;
    (void)LocalHour24;
}
