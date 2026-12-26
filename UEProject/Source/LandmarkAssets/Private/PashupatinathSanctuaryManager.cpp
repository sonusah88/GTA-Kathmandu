#include "PashupatinathSanctuaryManager.h"

APashupatinathSanctuaryManager::APashupatinathSanctuaryManager()
{
    PrimaryActorTick.bCanEverTick = false;
}

bool APashupatinathSanctuaryManager::IsGangaAaratiActive(float LocalTimeHour24) const
{
    return LocalTimeHour24 >= GangaAaratiStartHour24 && LocalTimeHour24 <= (GangaAaratiStartHour24 + 0.75f);
}
