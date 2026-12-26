using UnrealBuildTool;

public class EnvironmentAssets : ModuleRules
{
    public EnvironmentAssets(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        CppStandard = CppStandardVersion.Cpp20;
        PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "GeospatialSystems" });
    }
}
