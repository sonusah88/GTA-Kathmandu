using UnrealBuildTool;

public class TrafficAI : ModuleRules
{
    public TrafficAI(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        CppStandard = CppStandardVersion.Cpp20;
        PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "RoadSystems", "VehicleSystems" });
    }
}
