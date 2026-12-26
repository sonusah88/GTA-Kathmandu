#include "Misc/AutomationTest.h"
#include "GeospatialOriginSubsystem.h"
#include "KathmanduZoneGraphSubsystem.h"

IMPLEMENT_SIMPLE_AUTOMATION_TEST(
    FKathmanduGeospatialRoundTripTest,
    "GTAKathmandu.Geospatial.OriginRoundTrip",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::ProductFilter)

bool FKathmanduGeospatialRoundTripTest::RunTest(const FString& Parameters)
{
    const FVector OriginUE = UGeospatialOriginSubsystem::Utm45NToUE5Cm(
        UGeospatialOriginSubsystem::OriginUTMEastingM,
        UGeospatialOriginSubsystem::OriginUTMNorthingM,
        UGeospatialOriginSubsystem::OriginElevAMSL);
    TestTrue(TEXT("Origin maps to (0,0,0)"), OriginUE.Equals(FVector::ZeroVector, 0.01));

    double OutE = 0.0, OutN = 0.0, OutZ = 0.0;
    UGeospatialOriginSubsystem::UE5CmToUtm45N(FVector(15105.0, 6409.0, 0.0), OutE, OutN, OutZ);
    TestEqual(TEXT("BICC Easting"), OutE, 336053.95, 0.1);
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(
    FKathmanduLHTRoundaboutTest,
    "GTAKathmandu.Roads.ClockwiseLHTRoundabout",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::ProductFilter)

bool FKathmanduLHTRoundaboutTest::RunTest(const FString& Parameters)
{
    TArray<FVector2D> ClockwiseLoop = {
        FVector2D(1000.0, 0.0),
        FVector2D(0.0, 1000.0),
        FVector2D(-1000.0, 0.0),
        FVector2D(0.0, -1000.0)
    };
    TestTrue(TEXT("UE5 +X East / +Y South clockwise loop passes"),
        UKathmanduZoneGraphSubsystem::IsRoundaboutLoopClockwiseUE5(ClockwiseLoop));
    return true;
}
