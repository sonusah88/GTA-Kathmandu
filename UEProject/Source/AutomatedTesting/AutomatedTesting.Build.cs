using UnrealBuildTool;

public class AutomatedTesting : ModuleRules
{
    public AutomatedTesting(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        CppStandard = CppStandardVersion.Cpp20;
        PublicDependencyModuleNames.AddRange(new string[] {
            "Core", "CoreUObject", "Engine",
            "GeospatialSystems", "RoadSystems", "VehicleSystems", "LandmarkAssets"
        });
    }
}
