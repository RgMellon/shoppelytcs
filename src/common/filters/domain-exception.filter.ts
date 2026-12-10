import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { CampaignNotFoundError } from '../errors/ads.errors';
import {
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  InvalidPasswordError,
} from '../errors/auth.errors';
import {
  EmptyCostError,
  IncompleteFilamentError,
  ProductCostNotFoundError,
  ProductNotFoundError,
  VariantNotFoundError,
} from '../errors/catalog.errors';
import { DomainError } from '../errors/domain.error';
import {
  InvalidQuestionPeriodError,
  ModelNotConfiguredError,
  ModelUnavailableError,
  UnverifiedAnswerError,
} from '../errors/insights.errors';
import {
  InvalidDateRangeError,
  OrderNotFoundError,
} from '../errors/orders.errors';
import { SyncAlreadyRunningError } from '../errors/sync.errors';
import {
  InvalidCallbackError,
  MainAccountNotSupportedError,
  InvalidStateError,
  ShopIdMismatchError,
  DifferentShopNotSupportedError,
  ShopAlreadyConnectedError,
  ShopeeCredentialNotFoundError,
  ShopeeNotConnectedError,
  ShopeeReconnectRequiredError,
  ShopeeRefreshFailedError,
  ShopeeRequestFailedError,
  ShopeeShopChangedError,
} from '../errors/shopee.errors';

type ErrorClass = abstract new (...args: any[]) => DomainError;

const STATUS_BY_ERROR = new Map<ErrorClass, HttpStatus>([
  [EmailAlreadyRegisteredError, HttpStatus.CONFLICT],
  [InvalidCredentialsError, HttpStatus.UNAUTHORIZED],
  [InvalidPasswordError, HttpStatus.BAD_REQUEST],
  [InvalidCallbackError, HttpStatus.BAD_REQUEST],
  [MainAccountNotSupportedError, HttpStatus.BAD_REQUEST],
  [InvalidStateError, HttpStatus.BAD_REQUEST],
  [ShopIdMismatchError, HttpStatus.BAD_REQUEST],
  [DifferentShopNotSupportedError, HttpStatus.CONFLICT],
  [ShopAlreadyConnectedError, HttpStatus.CONFLICT],
  [ShopeeRequestFailedError, HttpStatus.BAD_GATEWAY],
  [ShopeeNotConnectedError, HttpStatus.FORBIDDEN],
  [ShopeeCredentialNotFoundError, HttpStatus.NOT_FOUND],
  [ShopeeRefreshFailedError, HttpStatus.BAD_GATEWAY],
  [ShopeeReconnectRequiredError, HttpStatus.FORBIDDEN],
  [ShopeeShopChangedError, HttpStatus.CONFLICT],
  [ProductNotFoundError, HttpStatus.NOT_FOUND],
  [VariantNotFoundError, HttpStatus.NOT_FOUND],
  [ProductCostNotFoundError, HttpStatus.NOT_FOUND],
  [EmptyCostError, HttpStatus.BAD_REQUEST],
  [IncompleteFilamentError, HttpStatus.BAD_REQUEST],
  [SyncAlreadyRunningError, HttpStatus.CONFLICT],
  [OrderNotFoundError, HttpStatus.NOT_FOUND],
  [InvalidDateRangeError, HttpStatus.BAD_REQUEST],
  [CampaignNotFoundError, HttpStatus.NOT_FOUND],
  [InvalidQuestionPeriodError, HttpStatus.BAD_REQUEST],
  [ModelUnavailableError, HttpStatus.BAD_GATEWAY],
  [UnverifiedAnswerError, HttpStatus.BAD_GATEWAY],
  [ModelNotConfiguredError, HttpStatus.SERVICE_UNAVAILABLE],
]);

@Catch(DomainError)
export class DomainExceptionFilter implements ExceptionFilter {
  catch(error: DomainError, host: ArgumentsHost) {
    const statusCode =
      STATUS_BY_ERROR.get(error.constructor as ErrorClass) ??
      HttpStatus.INTERNAL_SERVER_ERROR;

    host
      .switchToHttp()
      .getResponse<Response>()
      .status(statusCode)
      .json({ statusCode, code: error.code, message: error.message });
  }
}
