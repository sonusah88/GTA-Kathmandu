using UnrealBuildTool;

public class LandmarkAssets : ModuleRules
{
    public LandmarkAssets(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        CppStandard = CppStandardVersion.Cpp20;
        PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "GeospatialSystems", "EnvironmentAssets" });
    }
}
