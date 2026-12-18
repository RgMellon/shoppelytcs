import {
  simulateUnit,
  type UnitSimulationInput,
} from '../../domain/unit-simulation';

export class SimulateUnitEconomicsUseCase {
  execute(input: UnitSimulationInput) {
    return simulateUnit(input);
  }
}
