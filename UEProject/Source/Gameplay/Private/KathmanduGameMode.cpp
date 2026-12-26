#include "KathmanduGameMode.h"
#include "KathmanduPlayerController.h"

AKathmanduGameMode::AKathmanduGameMode()
{
    PlayerControllerClass = AKathmanduPlayerController::StaticClass();
}
