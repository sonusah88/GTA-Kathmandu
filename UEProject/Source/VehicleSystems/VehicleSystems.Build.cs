using UnrealBuildTool;

public class VehicleSystems : ModuleRules
{
    public VehicleSystems(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        CppStandard = CppStandardVersion.Cpp20;
        PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "ChaosVehicles", "PhysicsCore" });
    }
}
