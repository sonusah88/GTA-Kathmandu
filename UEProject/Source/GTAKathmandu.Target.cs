using UnrealBuildTool;

public class GTAKathmanduTarget : TargetRules
{
    public GTAKathmanduTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.V6;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_8;
        CppStandard = CppStandardVersion.Cpp20;
        ExtraModuleNames.AddRange(new string[] {
            "GeospatialSystems", "WorldGeneration", "EnvironmentAssets", "LandmarkAssets",
            "RoadSystems", "VehicleSystems", "TrafficAI", "PedestrianAI",
            "AudioSystems", "WeatherSystems", "Gameplay", "UI", "Optimization", "AutomatedTesting"
        });
    }
}
