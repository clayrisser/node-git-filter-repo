/**
 * Copyright 2021-2026 Silicon Hills LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

export interface HashMap<T = any> {
  [key: string]: T;
}

export interface Options {
  pipe: boolean;
  preserveOrigin: boolean;
  /** Override the python interpreter used to run git-filter-repo. */
  python?: string;
  /** Override the git-filter-repo script, defaulting to the vendored copy. */
  script?: string;
}

/**
 * Durations in seconds. Git stores timezone offsets as seconds east of UTC,
 * which is also the unit the python side of the bridge uses.
 */
export enum Time {
  Millisecond = 0.001,
  Second = 1,
  Minute = 60,
  Hour = 3600,
  Day = 86400,
}

/** Seconds since the unix epoch. */
export type UnixTimestamp = number;

/** Offset from UTC in seconds. */
export type Timezone = number;

export type DateArr = [UnixTimestamp, Timezone];
