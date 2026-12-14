import { Module } from "@nestjs/common";

import { CurrentsService } from "@/infrastructure/datasource/currents/currents.service";
import { MARKET_FETCH } from "@/infrastructure/datasource/datasource.constants";
import { GdeltService } from "@/infrastructure/datasource/gdelt/gdelt.service";
import { NEWS_SOURCES } from "@/infrastructure/datasource/news/news-source";
import { NewsDataService } from "@/infrastructure/datasource/newsdata/newsdata.service";
import { NewsroomService } from "@/infrastructure/datasource/newsroom/newsroom.service";

import { NewsService } from "./news.service";

@Module({
  providers: [
    { provide: MARKET_FETCH, useValue: fetch },
    CurrentsService,
    NewsDataService,
    GdeltService,
    NewsroomService,
    // The order they are asked in. Another source is one more here.
    {
      provide: NEWS_SOURCES,
      useFactory: (
        currents: CurrentsService,
        newsData: NewsDataService,
        gdelt: GdeltService
      ) => [currents, newsData, gdelt],
      inject: [CurrentsService, NewsDataService, GdeltService],
    },
    NewsService,
  ],
  exports: [NewsService],
})
export class NewsModule {}
