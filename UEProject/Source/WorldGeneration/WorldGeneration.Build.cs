using UnrealBuildTool;

public class WorldGeneration : ModuleRules
{
    public WorldGeneration(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        CppStandard = CppStandardVersion.Cpp20;
        PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "GeospatialSystems" });
    }
}
