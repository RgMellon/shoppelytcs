import { Controller, Get, Param, Query } from '@nestjs/common';
import { CurrentUserId } from '../../../common/auth/current-user.decorator';
import { ItemIdPipe } from '../../catalog/interface/pipes/shopee-id.pipe';
import { GetProductProfitUseCase } from '../application/use-cases/get-product-profit.use-case';
import { ListProductProfitsUseCase } from '../application/use-cases/list-product-profits.use-case';
import {
  ListProfitabilityDto,
  PagedPeriodQueryDto,
} from './dto/list-profitability.dto';
import { SummarizeProfitabilityUseCase } from '../application/use-cases/summarize-profitability.use-case';
import { ListProfitabilityAlertsUseCase } from '../application/use-cases/list-profitability-alerts.use-case';
import { BuildProfitabilityReportUseCase } from '../application/use-cases/build-profitability-report.use-case';
import { ReportQueryDto } from './dto/report-query.dto';
import { PeriodQueryDto } from './dto/period-query.dto';
import { SimulateUnitEconomicsUseCase } from '../application/use-cases/simulate-unit-economics.use-case';
import { SimulationQueryDto } from './dto/simulation-query.dto';

@Controller('profitability')
export class ProfitabilityController {
  constructor(
    private readonly getProductProfit: GetProductProfitUseCase,
    private readonly listProductProfits: ListProductProfitsUseCase,
    private readonly summarizeProfitability: SummarizeProfitabilityUseCase,
    private readonly listAlerts: ListProfitabilityAlertsUseCase,
    private readonly buildReport: BuildProfitabilityReportUseCase,
    private readonly simulateUnitEconomics: SimulateUnitEconomicsUseCase,
  ) {}

  @Get('simulation')
  simulation(@Query() query: SimulationQueryDto) {
    return this.simulateUnitEconomics.execute(query);
  }

  @Get('summary')
  summary(@CurrentUserId() userId: string, @Query() query: PeriodQueryDto) {
    return this.summarizeProfitability.execute(userId, query.period);
  }

  @Get('alerts')
  alerts(@CurrentUserId() userId: string, @Query() query: PagedPeriodQueryDto) {
    return this.listAlerts.execute(userId, query);
  }

  @Get('report')
  report(@CurrentUserId() userId: string, @Query() query: ReportQueryDto) {
    return this.buildReport.execute(userId, query.period);
  }

  @Get('products')
  products(
    @CurrentUserId() userId: string,
    @Query() query: ListProfitabilityDto,
  ) {
    return this.listProductProfits.execute(userId, query);
  }

  @Get('products/:itemId')
  product(
    @CurrentUserId() userId: string,
    @Param('itemId', ItemIdPipe) itemId: string,
    @Query() query: PeriodQueryDto,
  ) {
    return this.getProductProfit.execute(userId, itemId, query.period);
  }
}
