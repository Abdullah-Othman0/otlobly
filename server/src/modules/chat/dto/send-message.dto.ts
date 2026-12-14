import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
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
   * Re-sending a turn the agent could not finish (it needed a delivery pin).
   * The customer's words are already in the transcript, so they are not
   * stored a second time.
   */
  @IsOptional()
  @IsBoolean()
  replay?: boolean;

  /** The app's language switch; decides the reply language and dish names. */
  @IsOptional()
  @IsIn(['ar', 'en'])
  lang?: 'ar' | 'en';
}
