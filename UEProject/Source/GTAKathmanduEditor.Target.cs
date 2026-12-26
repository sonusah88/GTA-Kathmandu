using UnrealBuildTool;

public class GTAKathmanduEditorTarget : TargetRules
{
    public GTAKathmanduEditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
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
