import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ACTIONS } from '../agent/state';
import type { Action } from '../agent/state';

export class ActionArgsDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  query?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  item?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(20)
  qty?: number;
}

export class SendMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  content!: string;

  /**
   * Set when the customer tapped a control instead of typing. A tap is already
   * an unambiguous intent, so it skips the decider — no LLM guess, no latency.
   */
  @IsOptional()
  @IsIn(ACTIONS)
  action?: Action;

  @IsOptional()
  @ValidateNested()
  @Type(() => ActionArgsDto)
  args?: ActionArgsDto;

  /** Card edits (quantity steppers) change state without adding chat noise. */
  @IsOptional()
  @IsBoolean()
  silent?: boolean;

  /**
   * Where the customer is, if the client knows. Sent with the message rather
   * than through a separate endpoint — it changes as they move, and every chat
   * turn is already a round trip. Both or neither; a lone coordinate is
   * rejected below.
   */
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;
}
